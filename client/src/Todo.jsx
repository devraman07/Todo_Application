import "./Todo.css";

const Todo = () => {
  return (
    <div className="container">
       <div className="todo-input">
        <input type="text"  placeholder="enter your todo"/>
        <button>Enter</button>
       </div>
       <div className="todos"></div>
       
    </div>
  )
}

export default Todo